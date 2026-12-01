import { TRAFFIC_CAR_BODIES_ID } from '../../assets/traffic/car-body-schema.js';
import { AssetFactory } from '../engine/assets/registry.js';
import { isPositive, validateFields } from '../engine/assets/validation.js';

const models = ['panda', 'punto', 'smart', 'van'];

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
  if (!Array.isArray(collider.c) || !collider.c.length || !collider.c.every(circle => Array.isArray(circle) &&
      circle.length === 3 && Number.isFinite(circle[0]) && Number.isFinite(circle[1]) && isPositive(circle[2]))) {
    fail('collider.c', 'expected circles [x, z, positive radius]');
  }
}

validateParkedVehicle.references = ({ dependencies = [], model }, get, fail) => {
  if (dependencies.length && !Object.hasOwn(get(dependencies[0]).models ?? {}, model)) {
    fail('dependencies', 'missing body for parked model ' + model);
  }
};

/** Mount the traffic generator's existing lightweight geometries under their stable world model IDs. */
export function registerParkedVehicles(registry, buildParkedModels, register) {
  const geometries = buildParkedModels();
  const factory = new AssetFactory(registry, {
    'parked-traffic-model': asset => geometries[asset.model],
  });
  return Object.fromEntries(models.map(model => {
    const asset = registry.get('parked-' + model);
    const geometry = factory.create(asset.id);
    if (!geometry) throw new RangeError('Missing traffic geometry for ' + model);
    register(model, geometry, asset.appearance);
    return [model, asset.collider];
  }));
}
