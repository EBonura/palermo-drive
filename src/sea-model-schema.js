import { isFiniteTuple, isHexColor, isNonnegative, isPositive, isUnitInterval, validateFields } from './engine/assets/validation.js';

export const MARINE_FLEET_ID = 'marine-fleet';

const kinds = ['gozzo', 'yacht', 'ferry', 'buoy'];
const paints = ['band', 'top', 'bottom', 'deck'];
const tint = value => Number.isInteger(value) && value >= 0 && value <= 2;
const paint = value => Array.isArray(value) && value.length === 2 && isHexColor(value[0]) && tint(value[1]);
const segments = value => Number.isInteger(value) && value >= 3 && value <= 64;
const box = value => Array.isArray(value) && (value.length === 7 || value.length === 8) &&
  value.slice(0, 3).every(Number.isFinite) && value.slice(3, 6).every(isPositive) &&
  isHexColor(value[6]) && (value.length === 7 || tint(value[7]));
const courseParts = ['pedalo', 'slide', 'buoy'];
const coursePrimitive = part => Array.isArray(part) && part.length === 12 &&
  ['sphere', 'box', 'cylinder'].includes(part[0]) && isFiniteTuple(part.slice(1, 7), 6) &&
  part.slice(7, 10).every(isPositive) && isHexColor(part[10]) && (part[11] === 0 || part[11] === 1);
const colors = (value, count) => Array.isArray(value) && value.length === count && value.every(isHexColor);

export function validateMarineFleet(definition, fail) {
  validateFields(definition, ['id', 'category', 'schemaVersion', 'generator', 'dependencies', 'hullRows', 'models', 'course'], 'definition', fail);
  if (definition.id !== MARINE_FLEET_ID || definition.generator !== MARINE_FLEET_ID) fail('generator', 'expected marine-fleet');
  const { hullRows, models, course } = definition;
  validateFields(course, ['boatColors', 'buoyColors', ...courseParts], 'course', fail);
  if (!colors(course.boatColors, 4) || !colors(course.buoyColors, 2)) fail('course', 'expected four boat colors and two buoy colors');
  for (const key of courseParts) {
    if (!Array.isArray(course[key]) || !course[key].length || !course[key].every(coursePrimitive)) {
      fail('course.' + key, 'expected ordered primitives with center, rotation, scale, color and instance tint flag');
    }
  }
  if (!Array.isArray(hullRows) || hullRows.length !== 5 ||
      !hullRows.every((row, i) => isFiniteTuple(row, 2) && row.every(isUnitInterval) && (!i || row[0] > hullRows[i - 1][0])) ||
      hullRows[0][0] !== 0 || hullRows[4][0] !== 1 || hullRows[4][1] !== 0) {
    fail('hullRows', 'expected five ordered depth and width pairs from gunwale to keel');
  }
  validateFields(models, kinds, 'models', fail);
  for (const kind of kinds) {
    const field = 'models.' + kind, model = models[kind];
    const form = kind === 'buoy' ? 'rings' : 'hull';
    validateFields(model, [form, 'boxes', 'liveries'], field, fail);
    if (!Array.isArray(model.boxes) || !model.boxes.every(box)) fail(field + '.boxes', 'expected ordered boxes with positive dimensions, color and optional tint');
    if (!Array.isArray(model.liveries) || !model.liveries.length || !model.liveries.every(pair =>
      Array.isArray(pair) && pair.length === 2 && pair.every(isHexColor))) fail(field + '.liveries', 'expected pairs of instance colors');
    if (kind === 'buoy') {
      const { rings } = model;
      validateFields(rings, ['segments', 'angle', 'levels', 'paints'], field + '.rings', fail);
      if (!segments(rings.segments) || !isPositive(rings.angle) || !Array.isArray(rings.levels) || rings.levels.length < 2 ||
          !rings.levels.every((level, i) => isFiniteTuple(level, 2) && isPositive(level[1]) && (!i || level[0] > rings.levels[i - 1][0]))) {
        fail(field + '.rings', 'invalid buoy cross-sections');
      }
      if (!Array.isArray(rings.paints) || rings.paints.length !== rings.levels.length - 1 || !rings.paints.every(paint)) {
        fail(field + '.rings.paints', 'expected one color and tint for each band');
      }
    } else {
      const { hull } = model, dimensions = ['length', 'beam', 'freeboard', 'draft'];
      validateFields(hull, [...dimensions, 'rise', 'transom', 'segments', ...paints], field + '.hull', fail);
      if (!dimensions.every(key => isPositive(hull[key])) || !isNonnegative(hull.rise) || !isUnitInterval(hull.transom) ||
          !segments(hull.segments) || !paints.every(key => paint(hull[key]))) fail(field + '.hull', 'invalid hull dimensions or paint');
    }
  }
}
