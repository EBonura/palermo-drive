import { validatePrimitiveRecipe } from '../../geometry/primitive-model.js';

const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const positive = value => Number.isFinite(value) && value > 0;
const fields = (value, allowed, field, fail) => {
  if (!record(value)) fail(field, 'expected an object');
  for (const key of Object.keys(value)) if (!allowed.includes(key)) fail(field + '.' + key, 'unknown field');
};
const common = ['schemaVersion', 'id', 'category', 'generator', 'dependencies'];
const anchors = ['outside-building', 'sidewalk', 'meter'];
const yaws = ['fixed', 'random', 'wall-fixed', 'wall-random', 'wall-heading', 'road'];
const colliderFields = {
  solid: [],
  bend: ['thr', 'tilt', 'H'],
  object: ['thr', 'm', 'he', 'hc', 'ghost'],
};

export const assetValidators = {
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
    const p = def.placement;
    fields(p, ['kind', 'anchor', 'yaw', 'occupancy', 'clearance'], 'placement', fail);
    if (typeof p.kind !== 'string' || !/^[a-z][a-z0-9_]*$/.test(p.kind)) fail('placement.kind', 'expected a tile kind');
    if (!anchors.includes(p.anchor)) fail('placement.anchor', 'unknown anchor');
    if (!yaws.includes(p.yaw)) fail('placement.yaw', 'unknown orientation rule');
    for (const key of ['occupancy', 'clearance']) {
      if (key === 'clearance' && p[key] === undefined) continue;
      if (!Number.isFinite(p[key]) || p[key] < 0) fail('placement.' + key, 'expected a nonnegative radius');
    }
    const c = def.collider;
    if (!record(c) || !Object.prototype.hasOwnProperty.call(colliderFields, c.kind)) fail('collider.kind', 'unknown collision behavior');
    fields(c, ['kind', 'c', ...colliderFields[c.kind]], 'collider', fail);
    if (!Array.isArray(c.c) || !c.c.length || !c.c.every(circle => Array.isArray(circle) &&
        circle.length === 3 && Number.isFinite(circle[0]) && Number.isFinite(circle[1]) && positive(circle[2]))) {
      fail('collider.c', 'expected circles [x, z, positive radius]');
    }
    for (const key of colliderFields[c.kind]) {
      const value = c[key];
      const valid = key === 'he' ? Array.isArray(value) && value.length === 3 && value.every(positive)
        : key === 'ghost' ? typeof value === 'boolean' : positive(value);
      if (!valid) fail('collider.' + key, 'invalid parameter for ' + c.kind);
    }
  },
};
