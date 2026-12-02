import { isRecord as record, isPositive as positive, isNonnegative as nonnegative, isHexColor } from '../../src/engine/assets/validation.js';

export const TRAFFIC_PRESETS_ID = 'traffic-presets';

const runtimeFields = {
  model: 'model', length: 'L', width: 'W', height: 'hy', mass: 'mass',
  collisionCircles: 'circ', colors: 'cols', speedFactor: 'vf', acceleration: 'a', braking: 'b',
  headway: 'T', followingGap: 's0', turnRadius: 'rmin', speedCap: 'vcap', minimumRoadWidth: 'minW',
  pedestrianRoads: 'ped', offRoadChaseSpeed: 'copV', launchSpeed: 'yeetV',
  launchImpulse: 'yeetK', impactSpeedLoss: 'yeetJ', bus: 'bus', transit: 'transit', scooter: 'scooter',
};
const defaultFields = ['speedFactor', 'acceleration', 'braking', 'headway', 'followingGap',
  'turnRadius', 'speedCap', 'minimumRoadWidth'];
const flags = ['pedestrianRoads', 'bus', 'transit', 'scooter'];
const required = ['model', 'L', 'W', 'mass', 'circ', 'cols'];
const identifier = value => typeof value === 'string' && /^[a-z][a-zA-Z0-9-]*$/.test(value);
const colors = list => Array.isArray(list) && list.length > 0 && list.every(pair =>
  Array.isArray(pair) && pair.length === 2 && isHexColor(pair[0]) && positive(pair[1]));
const circles = list => Array.isArray(list) && list.length > 0 && list.every(pair =>
  Array.isArray(pair) && pair.length === 2 && Number.isFinite(pair[0]) && positive(pair[1]));

/** Resolve profiles in authoring order, retaining the shared arrays of inherited presets. */
export function resolveTrafficPresets(definition, fail = (field, message) => { throw new TypeError(field + ': ' + message); }) {
  const { defaults, palettes, presets } = definition;
  const translate = fields => Object.fromEntries(Object.entries(fields).map(([field, value]) => [
    runtimeFields[field], field === 'colors' && typeof value === 'string' ? palettes[value] : value,
  ]));
  const baseDefaults = translate(defaults), resolved = new Map();
  for (const [index, { id, base, ...fields }] of presets.entries()) {
    const field = 'presets.' + index;
    if (!identifier(id) || resolved.has(id)) fail(field + '.id', 'expected a unique traffic preset ID');
    if (base !== undefined && !resolved.has(base)) fail(field + '.base', 'expected an earlier traffic preset');
    const preset = { ...baseDefaults, ...resolved.get(base), ...translate(fields) };
    if (required.some(key => preset[key] === undefined)) fail(field, 'expected a model, dimensions, mass, collisions and palette');
    // Cars, pedestrian-road vans, buses and slow vehicles use different road classes.
    preset.cls = preset.bus ? 2 : preset.ped ? (preset.vcap < 15 || preset.scooter ? 3 : 1) : 0;
    resolved.set(id, preset);
  }
  return Object.fromEntries(resolved);
}

export function validateTrafficPresets(definition, fail) {
  const { defaults, palettes, presets, spawnWeights } = definition;
  for (const key of Object.keys(definition)) {
    if (!['id', 'category', 'schemaVersion', 'generator', 'dependencies', 'defaults', 'palettes', 'presets', 'spawnWeights'].includes(key)) {
      fail(key, 'unknown traffic profile field');
    }
  }
  if (!record(defaults) || Object.keys(defaults).length !== defaultFields.length || defaultFields.some(key =>
    !(key === 'minimumRoadWidth' ? nonnegative(defaults[key]) : positive(defaults[key])))) {
    fail('defaults', 'expected all driving defaults');
  }
  if (!record(palettes) || Object.entries(palettes).some(([key, value]) => !identifier(key) || !colors(value))) {
    fail('palettes', 'expected named weighted color palettes');
  }
  if (!Array.isArray(presets) || !presets.length) fail('presets', 'expected ordered traffic presets');
  for (const [index, row] of presets.entries()) {
    if (!record(row)) fail('presets.' + index, 'expected a preset record');
    for (const [key, value] of Object.entries(row)) {
      if (key === 'id' || key === 'base') continue;
      const valid = Object.hasOwn(runtimeFields, key) && (
        key === 'model' ? identifier(value)
        : key === 'colors' ? colors(value) || typeof value === 'string' && Object.hasOwn(palettes, value)
        : key === 'collisionCircles' ? circles(value)
        : flags.includes(key) ? typeof value === 'boolean'
        : key === 'minimumRoadWidth' ? nonnegative(value)
        : positive(value));
      if (!valid) fail('presets.' + index + '.' + key, 'invalid vehicle parameter');
    }
  }
  const sizes = { road: 3, street: 2, transit: 2, pedestrian: 2 };
  if (!record(spawnWeights) || Object.keys(spawnWeights).length !== 4 || Object.entries(sizes).some(([group, size]) => {
    const rows = spawnWeights[group];
    return !Array.isArray(rows) || !rows.length || rows.some(row => !Array.isArray(row) ||
      row.length !== size || !identifier(row[0]) || !row.slice(1).every(positive));
  })) fail('spawnWeights', 'expected ordered vehicle IDs and positive weights for each road group');
  resolveTrafficPresets(definition, fail);
}
