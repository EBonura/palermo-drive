import { validatePrimitiveRecipe } from '../../geometry/primitive-model.js';
import { validateBuildingProfile } from '../../building-profile.js';
import { validateFenceProfile } from '../../fence-profile.js';
import { validateLandmarkFootprints } from './landmark-footprint-schema.js';

const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const positive = value => Number.isFinite(value) && value > 0;
const fields = (value, allowed, field, fail) => {
  if (!record(value)) fail(field, 'expected an object');
  for (const key of Object.keys(value)) if (!allowed.includes(key)) fail(field + '.' + key, 'unknown field');
};
const common = ['schemaVersion', 'id', 'category', 'generator', 'dependencies'];
const anchors = ['outside-building', 'sidewalk', 'meter'];
const yaws = ['fixed', 'random', 'wall-fixed', 'wall-random', 'wall-heading', 'road'];
const bodyFields = ['m', 'he', 'hc', 'ghost'];
const flightFields = ['fly', ...bodyFields];
const colliderFields = {
  solid: [],
  bend: ['thr', 'tilt', 'H'],
  object: ['thr', ...bodyFields],
  bin: ['thr', 'bags', ...flightFields],
  bags: ['thr', 'n', 'slow'],
};

function validatePlacement(p, dependencies, fail) {
  if (p === null) return;
  fields(p, ['kind', 'anchor', 'yaw', 'occupancy', 'clearance', 'companion'], 'placement', fail);
  if (typeof p.kind !== 'string' || !/^[a-z][a-z0-9_]*$/.test(p.kind)) fail('placement.kind', 'expected a tile kind');
  if (!anchors.includes(p.anchor)) fail('placement.anchor', 'unknown anchor');
  if (!yaws.includes(p.yaw)) fail('placement.yaw', 'unknown orientation rule');
  for (const key of ['occupancy', 'clearance']) {
    if (key === 'clearance' && p[key] === undefined) continue;
    if (!Number.isFinite(p[key]) || p[key] < 0) fail('placement.' + key, 'expected a nonnegative radius');
  }
  if (p.companion !== undefined) {
    const companion = p.companion;
    fields(companion, ['asset', 'distance'], 'placement.companion', fail);
    if (!dependencies.includes(companion.asset)) fail('placement.companion.asset', 'expected a declared prop dependency');
    if (!positive(companion.distance)) fail('placement.companion.distance', 'expected a positive offset along local X');
  }
}

export const assetValidators = {
  building: validateBuildingProfile,
  fence: validateFenceProfile,
  landmark: validateLandmarkFootprints,
  material(def, fail) {
    fields(def, [...common, 'doubleSided', 'tint'], 'definition', fail);
    if (def.generator !== 'prop-material') fail('generator', 'expected prop-material');
    for (const field of ['doubleSided', 'tint']) {
      if (typeof def[field] !== 'boolean') fail(field, 'expected a boolean');
    }
  },
  prop(def, fail) {
    fields(def, [...common, 'geometry', 'material', 'placement', 'collider'], 'definition', fail);
    if (def.generator !== 'primitive') fail('generator', 'expected primitive');
    if (!def.dependencies?.includes(def.material)) fail('material', 'expected a declared material dependency');
    try { validatePrimitiveRecipe(def.id, def.geometry); } catch (error) { fail('geometry', error.message); }
    validatePlacement(def.placement, def.dependencies, fail);
    const c = def.collider;
    if (c === null) return;
    if (!record(c) || !Object.prototype.hasOwnProperty.call(colliderFields, c.kind)) fail('collider.kind', 'unknown collision behavior');
    const airborneBend = c.kind === 'bend' && flightFields.some(key => Object.prototype.hasOwnProperty.call(c, key));
    const parameters = airborneBend ? [...colliderFields.bend, ...flightFields] : colliderFields[c.kind];
    fields(c, ['kind', 'c', ...parameters], 'collider', fail);
    if (!Array.isArray(c.c) || !c.c.length || !c.c.every(circle => Array.isArray(circle) &&
        circle.length === 3 && Number.isFinite(circle[0]) && Number.isFinite(circle[1]) && positive(circle[2]))) {
      fail('collider.c', 'expected circles [x, z, positive radius]');
    }
    for (const key of parameters) {
      const value = c[key];
      const valid = key === 'he' ? Array.isArray(value) && value.length === 3 && value.every(positive)
        : key === 'ghost' ? typeof value === 'boolean'
        : key === 'bags' || key === 'n' ? Number.isSafeInteger(value) && value >= 0
        : key === 'slow' ? Number.isFinite(value) && value >= 0 && value <= 1
        : positive(value);
      if (!valid) fail('collider.' + key, 'invalid parameter for ' + c.kind);
    }
  },
};
